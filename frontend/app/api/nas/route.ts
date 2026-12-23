import { workflowServerAccess } from '@/lib/server/workflowIssuesHttp';
import { google } from 'googleapis';
import { NextResponse } from 'next/server';
import { Readable } from 'node:stream';

// ID-ul fix al folderului tău părinte
const ID_LIBRARIE_PRODUCTIE = "1DmoQBRvqMqktiqM4OPAAENOBIglQ_1tu";

/**
 * Inițializare Client Google Auth
 * O punem într-o funcție pentru a ne asigura că variabilele sunt citite la fiecare cerere
 */
function getDriveClient() {
  const clientId = process.env.GOOGLE_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
  const refreshToken = process.env.GOOGLE_REFRESH_TOKEN;

  if (!clientId || !clientSecret || !refreshToken) {
    throw new Error("Lipsesc variabilele de mediu GOOGLE în Vercel!");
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
  const actualParent = parentId || ID_LIBRARIE_PRODUCTIE;

  const query = `name = '${cleanName}' and '${actualParent}' in parents and mimeType = 'application/vnd.google-apps.folder' and trashed = false`;
  
  const res = await drive.files.list({ q: query, fields: 'files(id, name)', spaces: 'drive' });
  if ((res.data.files?.length ?? 0) > 1) throw new Error('Ambiguous folder');
  return res.data.files?.[0]?.id ?? null;
}

// --- HANDLERS API ---

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const root = searchParams.get('root');
    const path = searchParams.get('path');

    if (!root || !path) return NextResponse.json([]);

    const drive = getDriveClient();
    
    // Găsim folderul rădăcină al comenzii
    const rootId = await findFolderId(drive, root);
    if (!rootId) {
        console.log(`⚠️ Folderul root [${root}] nu există.`);
        return NextResponse.json([]);
    }

    // Găsim subfolderul (Vanzari, Design, etc.)
    const subId = await findFolderId(drive, path, rootId);
    if (!subId) {
        console.log(`⚠️ Subfolderul [${path}] nu există în [${root}].`);
        return NextResponse.json([]);
    }

    const res = await drive.files.list({
      q: `'${subId}' in parents and trashed = false and mimeType != 'application/vnd.google-apps.folder'`,
      fields: 'files(id, name, size, webViewLink)',
    });

    return NextResponse.json(res.data.files?.map((f) => ({
        name: f.name, 
        id: f.id, 
        url: f.webViewLink 
    })) || []);

  } catch {
    return NextResponse.json({ error: 'Operația Google Drive a eșuat.' }, { status: 500 });
  }
}

// Only a confirmed conversion can rename a direct child of the production library.
async function renameQuote(request: Request, data: FormData) {
  const id = data.get('orderId');
  const origin = request.headers.get('origin');
  if (origin && origin !== new URL(request.url).origin) return NextResponse.json({error:'Origine invalidă.'},{status:403});
  if (typeof id !== 'string' || !/^[a-zA-Z0-9_-]{1,64}$/.test(id)) return NextResponse.json({error:'Comandă invalidă.'},{status:400});
  const actor = await workflowServerAccess.authenticate(request).catch(() => null);
  if (!actor) return NextResponse.json({error:'Autentificare necesară.'},{status:401});
  const raw = actor.client.authStore.record?.roluri;
  const roles: string[] = (Array.isArray(raw) ? raw : [raw]).filter(role => typeof role === 'string' && role.length > 0);
  if (!roles.includes('admin')) {
    const rules = await actor.client.collection('role_permissions').getFullList({ requestKey:null });
    if (!rules.some(r => (roles.includes(r.role_id) || roles.includes(r.role_name)) && r.permissions?.fise_comanda === 'edit')) {
      return NextResponse.json({error:'Acces refuzat.'},{status:403});
    }
  }
  const order = await actor.client.collection('comenzi').getOne(id, { fields:'id,client,titlu,ibee_id,este_ferma' });
  if (!order.este_ferma || !order.ibee_id || !order.client || !order.titlu) return NextResponse.json({error:'Comandă neconfirmată.'},{status:409});
  const clean = (text:string) => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const source = clean(order.client) + ' - Cotatie - ' + clean(order.titlu);
  const target = [order.ibee_id,order.client,order.titlu].join('_').replace(/[^a-z0-9]/gi,'_');
  if (data.get('oldName') !== source || data.get('newName') !== target) return NextResponse.json({error:'Datele comenzii s-au schimbat.'},{status:409});
  const drive = getDriveClient();
  const folder = await findFolderId(drive,source);
  if (!folder) return NextResponse.json({error:'Folderul cotației nu a fost găsit.'},{status:404});
  if (await findFolderId(drive,target)) return NextResponse.json({error:'Există deja un folder pentru comandă.'},{status:409});
  await drive.files.update({fileId:folder,requestBody:{name:target}});
  return NextResponse.json({ok:true});
}

export async function POST(request: Request) {
  try {
    const data = await request.formData();
    if (data.get('action') === 'make_firm') return await renameQuote(request,data);
    const file = data.get('file');
    const rootName = data.get('root');
    const pathName = data.get('path');
    if (!file || typeof file === 'string' || typeof rootName !== 'string' || !rootName.trim() || typeof pathName !== 'string' || !pathName.trim()) {
      return NextResponse.json({ error: 'Fișier sau folder invalid.' }, { status: 400 });
    }

    const drive = getDriveClient();

    const rootId = await findFolderId(drive, rootName);
    if (!rootId) {
        return NextResponse.json({ error: "Folderul comenzii nu există pe Drive." }, { status: 404 });
    }

    let subId = await findFolderId(drive, pathName, rootId);
    if (!subId) {
        const folder = await drive.files.create({
            requestBody: { name: cleanFolderName(pathName), parents: [rootId], mimeType: 'application/vnd.google-apps.folder' },
            fields: 'id'
        });
        if (!folder.data.id) throw new Error("Missing folder id");
        subId = folder.data.id;
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    await drive.files.create({
      requestBody: { name: file.name, parents: [subId] },
      media: { mimeType: file.type, body: Readable.from(buffer) },
      fields: 'id',
    });

    return NextResponse.json({ success: true });
  } catch {
    return NextResponse.json({ error: 'Operația Google Drive a eșuat.' }, { status: 500 });
  }
}

export async function DELETE(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const id = searchParams.get('id');
    if (!id) return NextResponse.json({ error: "Lipsă ID" }, { status: 400 });

    const drive = getDriveClient();
    await drive.files.update({ fileId: id, requestBody: { trashed: true } });
    return NextResponse.json({ success: true });
  } catch {
    return NextResponse.json({ error: 'Operația Google Drive a eșuat.' }, { status: 500 });
  }
}
