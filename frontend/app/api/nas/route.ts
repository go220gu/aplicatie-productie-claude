import { google } from 'googleapis';
import { NextResponse } from 'next/server';
// @ts-ignore
import streamifier from 'streamifier';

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
async function findFolderId(drive: any, name: string, parentId?: string) {
  const cleanName = cleanFolderName(name);
  const actualParent = parentId || ID_LIBRARIE_PRODUCTIE;

  const query = `name = '${cleanName}' and '${actualParent}' in parents and mimeType = 'application/vnd.google-apps.folder' and trashed = false`;
  
  try {
    const res = await drive.files.list({ 
      q: query, 
      fields: 'files(id, name)',
      spaces: 'drive'
    });
    return res.data.files && res.data.files.length > 0 ? res.data.files[0].id : null;
  } catch (e) {
    console.error("❌ Eroare findFolderId:", e);
    return null;
  }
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

    return NextResponse.json(res.data.files?.map((f: any) => ({ 
        name: f.name, 
        id: f.id, 
        url: f.webViewLink 
    })) || []);

  } catch (error: any) {
    console.error("❌ GET Error:", error.message);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const data = await request.formData();
    const file = data.get('file') as File;
    const rootName = data.get('root') as string;
    const pathName = data.get('path') as string;

    const drive = getDriveClient();

    let rootId = await findFolderId(drive, rootName);
    if (!rootId) {
        return NextResponse.json({ error: "Folderul comenzii nu există pe Drive." }, { status: 404 });
    }

    let subId = await findFolderId(drive, pathName, rootId);
    if (!subId) {
        const folder = await drive.files.create({
            requestBody: { name: cleanFolderName(pathName), parents: [rootId], mimeType: 'application/vnd.google-apps.folder' },
            fields: 'id'
        });
        subId = folder.data.id!;
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    await drive.files.create({
      requestBody: { name: file.name, parents: [subId] },
      media: { mimeType: file.type, body: streamifier.createReadStream(buffer) },
      fields: 'id',
    });

    return NextResponse.json({ success: true });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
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
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}