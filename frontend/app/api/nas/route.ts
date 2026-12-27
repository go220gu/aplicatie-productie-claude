import { workflowServerAccess } from '@/lib/server/workflowIssuesHttp';
import { google } from 'googleapis';
import { NextResponse } from 'next/server';
import { Readable } from 'node:stream';
import type { ReadableStream } from 'node:stream/web';

// Dosarul părinte din Google Drive, stabilit la configurare
const libraryFolder = () => { const id = process.env.GOOGLE_DRIVE_FOLDER_ID; if (!id) throw new Error('Google Drive nu este configurat.'); return id; };

/**
 * Inițializare Client Google Auth
 * O punem într-o funcție pentru a ne asigura că variabilele sunt citite la fiecare cerere
 */
function getDriveClient() {
  const clientId = process.env.GOOGLE_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
  const refreshToken = process.env.GOOGLE_REFRESH_TOKEN;

  if (!clientId || !clientSecret || !refreshToken) {
    throw new Error("Google Drive nu este configurat.");
  }

  const oauth2Client = new google.auth.OAuth2(
    clientId,
    clientSecret,
    "https://developers.google.com/oauthplayground"
  );

  oauth2Client.setCredentials({ refresh_token: refreshToken });

  return google.drive({ version: 'v3', auth: oauth2Client });
}

const cleanFolderName = (name: string) => {
  if (!name) return 'Nespecificat';
  return name.toString().replace(/[/\\?%*:|"<>]/g, '-').trim();
};

/**
 * Căutare Folder
 */
async function findFolderId(drive: ReturnType<typeof getDriveClient>, name: string, parentId?: string) {
  const cleanName = cleanFolderName(name).replaceAll("'", "\\'");
  const actualParent = parentId || libraryFolder();

  const query = `name = '${cleanName}' and '${actualParent}' in parents and mimeType = 'application/vnd.google-apps.folder' and trashed = false`;
  
  const res = await drive.files.list({ q: query, fields: 'nextPageToken, files(id, name)', spaces: 'drive' });
  if (res.data.nextPageToken || (res.data.files?.length ?? 0) > 1) throw new Error('Ambiguous folder');
  return res.data.files?.[0]?.id ?? null;
}

type Actor = Awaited<ReturnType<typeof workflowServerAccess.authenticate>>;
type Input = {get(name: string): FormDataEntryValue | null};
const folders = ['Vanzari', 'Proiectare', 'DTP', 'Productie', 'Livrare', 'Design'];
const errorResponse = (status: number, error: string) => NextResponse.json({error}, {status});
const denied = () => errorResponse(403, 'Acces refuzat.');

async function access(request: Request, write: boolean) {
  const origin = request.headers.get('origin');
  if (origin && origin !== new URL(request.url).origin) return denied();
  const actor = await workflowServerAccess.authenticate(request).catch(() => null);
  if (!actor) return errorResponse(401, 'Autentificare necesară.');
  const raw = actor.client.authStore.record?.roluri;
  const roles: string[] = (Array.isArray(raw) ? raw : [raw]).filter(role => typeof role === 'string' && role.length > 0);
  if (roles.includes('admin')) return actor;
  const rules = await actor.client.collection('role_permissions').getFullList({ requestKey:null });
  const allowed = rules.some(row => {
    const level = row.permissions?.fise_comanda;
    return (roles.includes(row.role_id) || roles.includes(row.role_name)) && (level === 'edit' || (!write && level === 'view'));
  });
  return allowed ? actor : denied();
}

async function orderFolders(actor: Actor, input: Input) {
  const id = input.get('orderId');
  if (typeof id !== 'string' || !/^[a-zA-Z0-9_-]{1,64}$/.test(id)) return errorResponse(400,'Comandă invalidă.');
  // The user's own PocketBase session applies per-order visibility.
  const order = await actor.client.collection('comenzi').getOne(id, {
    fields:'id,client,titlu,ibee_id,numar,este_ferma', requestKey:null
  }).catch((e: unknown) => {
    if (e && typeof e === 'object' && 'status' in e && (e.status === 403 || e.status === 404)) return null;
    throw e;
  });
  if (!order || order.id !== id) return denied();
  if (!order.client?.trim() || !order.titlu?.trim() || (order.este_ferma && !order.ibee_id)) {
    return errorResponse(409,'Datele comenzii sunt incomplete.');
  }
  const clean = (text:string) => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const source = clean(order.client) + ' - Cotatie - ' + clean(order.titlu);
  const target = [order.ibee_id,order.client,order.titlu].join('_').replace(/[^a-z0-9]/gi,'_');
  return {source, target, confirmed:order.este_ferma, root:order.este_ferma ? target : source};
}

async function directory(actor: Actor, input: Input) {
  const order = await orderFolders(actor, input);
  if ('status' in order) return order;
  const path = input.get('path');
  if (typeof path !== 'string' || !folders.includes(path)) return errorResponse(400,'Subfolder invalid.');
  if (input.get('root') !== null && input.get('root') !== order.root) return errorResponse(409,'Folderul comenzii s-a schimbat.');
  const drive = getDriveClient();
  const rootId = await findFolderId(drive, order.root);
  if (!rootId) return errorResponse(404,'Folderul comenzii nu există pe Drive.');
  return {drive, rootId, path, subId:await findFolderId(drive, path, rootId)};
}

async function monitored(operation: string, run: () => Promise<Response>) {
  const started = Date.now();
  let response: Response;
  try {
    response = await run();
  } catch {
    response = errorResponse(500,'Operația cu documente a eșuat.');
  }
  // Keep document names, identifiers, credentials and provider errors out of logs.
  const elapsedMs = Date.now() - started;
  const event = { operation, status: response.status, elapsedMs };
  if (response.status >= 500) console.error('[documents]', event);
  else if (elapsedMs >= 3000) console.warn('[documents]', event);
  return response;
}

export async function GET(request: Request) {
  return monitored('GET', async () => {
    const actor = await access(request, false);
    if ('status' in actor) return actor;
    const dir = await directory(actor, new URL(request.url).searchParams);
    if ('status' in dir) return dir;
    const results = [];
    let pageToken: string | undefined;
    if (dir.subId) do {
      const res = await dir.drive.files.list({
        q: `'${dir.subId}' in parents and trashed = false and mimeType != 'application/vnd.google-apps.folder'`,
        fields:'nextPageToken, files(id, name, webViewLink)', pageToken, pageSize:1000
      });
      for (const f of res.data.files ?? []) results.push({name:f.name,id:f.id,url:f.webViewLink});
      pageToken = res.data.nextPageToken || undefined;
    } while (pageToken);
    return NextResponse.json(results, {headers:{'Cache-Control':'private, no-store'}});
  });
}

async function renameQuote(actor: Actor, data: FormData) {
  const order = await orderFolders(actor, data);
  if ('status' in order) return order;
  if (!order.confirmed) return errorResponse(409,'Comandă neconfirmată.');
  const {source,target} = order;
  if (data.get('oldName') !== source || data.get('newName') !== target) return NextResponse.json({error:'Datele comenzii s-au schimbat.'},{status:409});
  const drive = getDriveClient();
  const folder = await findFolderId(drive,source);
  if (!folder) return NextResponse.json({error:'Folderul cotației nu a fost găsit.'},{status:404});
  if (await findFolderId(drive,target)) return NextResponse.json({error:'Există deja un folder pentru comandă.'},{status:409});
  await drive.files.update({fileId:folder,requestBody:{name:target}});
  return NextResponse.json({ok:true});
}

export async function POST(request: Request) {
  return monitored('POST', async () => {
    const actor = await access(request, true);
    if ('status' in actor) return actor;
    const data = await request.formData();
    if (data.get('action') === 'make_firm') return await renameQuote(actor,data);
    const file = data.get('file');
    if (!file || typeof file === 'string' || !file.name?.trim()) return errorResponse(400,'Fișier invalid.');
    const dir = await directory(actor, data);
    if ('status' in dir) return dir;
    const {drive,rootId,path:pathName} = dir;
    let subId = dir.subId;
    if (!subId) {
        const folder = await drive.files.create({
            requestBody: { name: cleanFolderName(pathName), parents: [rootId], mimeType: 'application/vnd.google-apps.folder' },
            fields: 'id'
        });
        if (!folder.data.id) throw new Error("Missing folder id");
        subId = folder.data.id;
    }

    await drive.files.create({
      requestBody: { name: file.name, parents: [subId] },
      media: { mimeType: file.type, body: Readable.fromWeb(file.stream() as ReadableStream<Uint8Array>) },
      fields: 'id',
    });

    return NextResponse.json({ success: true });
  });
}

export async function DELETE(request: Request) {
  return monitored('DELETE', async () => {
    const actor = await access(request, true);
    if ('status' in actor) return actor;
    const input = new URL(request.url).searchParams;
    const id = input.get('id');
    if (!id || !/^[a-zA-Z0-9_-]+$/.test(id)) return errorResponse(400,'Fișier invalid.');
    const dir = await directory(actor, input);
    if ('status' in dir) return dir;
    if (!dir.subId) return errorResponse(404,'Subfolderul nu există.');
    const {data:file} = await dir.drive.files.get({fileId:id,fields:'parents,mimeType,trashed'});
    if (file.trashed || !file.mimeType || file.mimeType === 'application/vnd.google-apps.folder' ||
        file.parents?.length !== 1 || file.parents[0] !== dir.subId) return denied();
    await dir.drive.files.update({fileId:id,requestBody:{trashed:true}});
    return NextResponse.json({success:true});
  });
}
