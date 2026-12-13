import { Connection, PublicKey, TransactionInstruction, TransactionMessage, VersionedTransaction } from '@solana/web3.js';
export const SOL_MINT='So11111111111111111111111111111111111111112';
export const USDC_MINT='EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v';
export type SolanaNetwork='mainnet'|'devnet';

/** Jupiter's legacy v6 host is decommissioned; the free lite swap API replaces it. */
const JUPITER_SWAP_BASE=process.env.JUPITER_SWAP_API_URL ?? 'https://lite-api.jup.ag/swap/v1';

function rpcUrl(network: SolanaNetwork): string {
  if (network==='devnet') return process.env.SOLANA_DEVNET_RPC_URL ?? 'https://api.devnet.solana.com';
  return process.env.SOLANA_RPC_URL ?? 'https://api.mainnet-beta.solana.com';
}

export function getConnection(network: SolanaNetwork='mainnet'): Connection {
  return new Connection(rpcUrl(network),'confirmed');
}

export async function buildDefensiveSwap(account: string, network: SolanaNetwork='mainnet'): Promise<VersionedTransaction> {
  if (network==='devnet') throw new Error('Jupiter liquidity is mainnet-only — switch the network toggle to Mainnet to build a hedge transaction.');

  let owner: PublicKey;
  try { owner=new PublicKey(account); }
  catch { throw new Error('Invalid Solana wallet address'); }

  const connection=getConnection(network);
  let balance: number;
  try { balance=Number(await connection.getBalance(owner)); }
  catch (error) { throw new Error(`Solana RPC unreachable (${rpcUrl(network)}): ${error instanceof Error ? error.message : 'unknown error'}`); }

  const lamports=Math.min(Math.floor(balance*0.05),100_000_000);
  if(lamports<=5000) throw new Error('Wallet has insufficient spendable SOL for a defensive swap');

  const params=new URLSearchParams({inputMint:SOL_MINT,outputMint:USDC_MINT,amount:String(lamports),slippageBps:'100'});
  const quoteRes=await fetchJupiter(`${JUPITER_SWAP_BASE}/quote?${params}`, 'Jupiter quote');
  const quote=await quoteRes.json() as Record<string,unknown>;
  const swapRes=await fetchJupiter(`${JUPITER_SWAP_BASE}/swap`, 'Jupiter swap build', {method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({quoteResponse:quote,userPublicKey:owner.toBase58(),wrapAndUnwrapSol:true,dynamicComputeUnitLimit:true})});
  const result=await swapRes.json() as {swapTransaction?:string; error?:string; errorCode?:string};
  if(!result.swapTransaction) throw new Error(`Jupiter returned no swap transaction${result.error?`: ${result.error}`:''}`);
  return VersionedTransaction.deserialize(Buffer.from(result.swapTransaction,'base64'));
}

export const TOKEN_PROGRAM_ID = new PublicKey('TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA');

/** Build a user-signed SPL Token approval or revoke transaction. */
export async function buildTokenDelegateTransaction(input: {
  owner: string;
  tokenAccount: string;
  mint: string;
  action: 'approve' | 'revoke';
  amountBaseUnits?: string;
  network?: SolanaNetwork;
}): Promise<VersionedTransaction> {
  let owner: PublicKey, tokenAccount: PublicKey, mint: PublicKey;
  let delegate: PublicKey | null = null;
  try {
    owner = new PublicKey(input.owner);
    tokenAccount = new PublicKey(input.tokenAccount);
    mint = new PublicKey(input.mint);
    if (input.action === 'approve') {
      const delegateText = process.env.NEXT_PUBLIC_APSIS_DELEGATE_PUBKEY;
      if (!delegateText) throw new Error('Set NEXT_PUBLIC_APSIS_DELEGATE_PUBKEY before creating an approval.');
      delegate = new PublicKey(delegateText);
    }
  } catch (cause) {
    if (cause instanceof Error && cause.message.startsWith('Set NEXT_PUBLIC_')) throw cause;
    throw new Error('Owner, token account, mint, or delegate address is invalid.');
  }
  if (![new PublicKey(SOL_MINT).toBase58(), new PublicKey(USDC_MINT).toBase58()].includes(mint.toBase58())) {
    throw new Error('Only wrapped SOL and USDC approvals are supported.');
  }

  const connection = getConnection(input.network ?? 'mainnet');
  const accountInfo = await connection.getAccountInfo(tokenAccount, 'confirmed');
  if (!accountInfo || !accountInfo.owner.equals(TOKEN_PROGRAM_ID) || accountInfo.data.length < 165) {
    throw new Error('Token account was not found or is not owned by the SPL Token program.');
  }
  const data = Buffer.from(accountInfo.data);
  if (!new PublicKey(data.subarray(0, 32)).equals(mint)) throw new Error('Token account mint does not match the selected token.');
  if (!new PublicKey(data.subarray(32, 64)).equals(owner)) throw new Error('Connected wallet is not the token account owner.');

  const sourceKey = { pubkey: tokenAccount, isSigner: false, isWritable: true };
  const ownerKey = { pubkey: owner, isSigner: true, isWritable: false };
  const keys = input.action === 'approve'
    ? [sourceKey, { pubkey: delegate!, isSigner: false, isWritable: false }, ownerKey]
    : [sourceKey, ownerKey];
  let instructionData: Buffer;
  if (input.action === 'approve') {
    if (!input.amountBaseUnits || !/^\d+$/.test(input.amountBaseUnits)) throw new Error('Approval amount must be a positive integer in base units.');
    const amount = BigInt(input.amountBaseUnits);
    if (amount <= BigInt(0) || amount > BigInt('18446744073709551615')) throw new Error('Approval amount is outside the supported SPL Token range.');
    const current = BigInt((await connection.getTokenAccountBalance(tokenAccount, 'confirmed')).value.amount);
    if (amount > current) throw new Error('Approval amount exceeds this token account balance.');
    instructionData = Buffer.alloc(9);
    instructionData[0] = 4;
    instructionData.writeBigUInt64LE(amount, 1);
  } else {
    instructionData = Buffer.from([5]);
  }
  const instruction = new TransactionInstruction({ programId: TOKEN_PROGRAM_ID, keys, data: instructionData });
  const { blockhash } = await connection.getLatestBlockhash('confirmed');
  const message = new TransactionMessage({ payerKey: owner, recentBlockhash: blockhash, instructions: [instruction] }).compileToV0Message();
  return new VersionedTransaction(message);
}

async function fetchJupiter(url: string, label: string, init?: RequestInit): Promise<Response> {
  let response: Response;
  try { response=await fetch(url, {cache:'no-store', ...init}); }
  catch (error) { throw new Error(`${label} unreachable: ${error instanceof Error ? error.message : 'network error'}`); }
  if(!response.ok) {
    let detail='';
    try { const body=await response.clone().json() as {error?:string; message?:string}; detail=body.error??body.message??''; } catch { /* non-JSON error body */ }
    throw new Error(`${label} failed (${response.status})${detail?`: ${detail}`:''}`);
  }
  return response;
}
