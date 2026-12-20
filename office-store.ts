import {get,list,put} from '@vercel/blob';

const access = 'private' as const;
export async function readRecord(path: string) {
  const result = await get(path, {access,useCache:false});
  if (!result || result.statusCode !== 200) return null;
  const value = await new Response(result.stream).json();
  return {value, etag:result.blob.etag};
}

export async function saveRecord(path: string, data: unknown, etag?: string, replace=false) {
  await put(path, JSON.stringify(data),{
    access, addRandomSuffix:false, contentType:'application/json',
    ...(etag ? {ifMatch:etag} : {allowOverwrite:replace}),
  });
}

export async function records(prefix: string) {
  const rows = [];
  let cursor: string | undefined;
  do {
    const page = await list({prefix, cursor, limit:10});
    const batch = await Promise.all(page.blobs.map(item=>readRecord(item.pathname)));
    for (const record of batch) if (record) rows.push(record.value);
    cursor = page.hasMore ? page.cursor : undefined;
  } while (cursor);
  return rows.sort((a,b)=>b.createdAt.localeCompare(a.createdAt));
}
