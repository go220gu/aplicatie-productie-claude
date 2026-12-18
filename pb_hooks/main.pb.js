/// <reference path="../pb_data/types.d.ts" />

// --- LOGICA CREARE ---
onRecordAfterCreateSuccess((e) => {
    try {
        const record = e.record;

        // 1. Preluare setari (Logica locala ca sa evitam not-defined)
        let nasRoot = "\\\\192.168.0.41\\Fileserv\\!!!Test Aplicatie\\"; 
        try {
            const settings = $app.findFirstRecordByFilter("app_settings", "id != ''");
            if (settings) { nasRoot = settings.getString("nas_path") || nasRoot; }
        } catch (sErr) {}

        const clean = (s) => s ? s.toString().replace(/[/\\?%*:|"<>]/g, '-').trim() : "Nespecificat";
        const folderName = `${clean(record.get("client"))} - Cotatie - ${clean(record.get("titlu"))}`;
        let baseNas = nasRoot.endsWith("\\") || nasRoot.endsWith("/") ? nasRoot : nasRoot + "\\";
        
        const pathNas = baseNas + folderName;
        const pathDrive = "G:\\My Drive\\Comenzi_Productie\\" + folderName;

        // 2. Creare fizica
        try { $os.mkdirAll(pathNas, 0o777); } catch (err) {}
        try { $os.mkdirAll(pathDrive, 0o777); } catch (err) {}

        // 3. Salvare DB
        $app.db()
            .newQuery("UPDATE comenzi SET path_nas={:nas}, path_drive={:drive} WHERE id={:id}")
            .bind({ nas: pathNas, drive: pathDrive, id: record.id })
            .execute();
            
        console.log("[FolderBot] ✅ Foldere noi create.");
    } catch (err) { console.log("[FolderBot] ❌ Err Create: " + err); }
    try { e.next(); } catch(n) {}
}, "comenzi");

// --- LOGICA UPDATE / REGENERARE ---
onRecordAfterUpdateSuccess((e) => {
    try {
        const record = e.record;

        // 1. Preluare setari
        let nasRoot = "\\\\192.168.0.41\\Fileserv\\!!!Test Aplicatie\\"; 
        try {
            const settings = $app.findFirstRecordByFilter("app_settings", "id != ''");
            if (settings) { nasRoot = settings.getString("nas_path") || nasRoot; }
        } catch (sErr) {}

        const clean = (s) => s ? s.toString().replace(/[/\\?%*:|"<>]/g, '-').trim() : "Nespecificat";
        const isFerma = record.getBool("este_ferma");
        const ibee = record.getString("ibee_id");
        
        let folderName = "";
        if (isFerma && ibee !== "") {
            folderName = `${clean(record.get("client"))} - ${clean(ibee)} - ${clean(record.get("titlu"))}`;
        } else {
            folderName = `${clean(record.get("client"))} - Cotatie - ${clean(record.get("titlu"))}`;
        }

        let baseNas = nasRoot.endsWith("\\") || nasRoot.endsWith("/") ? nasRoot : nasRoot + "\\";
        const pathNas = baseNas + folderName;
        const pathDrive = "G:\\My Drive\\Comenzi_Productie\\" + folderName;

        // 2. Creare foldere principale
        try { $os.mkdirAll(pathNas, 0o777); } catch (err) {}
        try { $os.mkdirAll(pathDrive, 0o777); } catch (err) {}

        // 3. Creare subfoldere daca e Ferma
        if (isFerma && ibee !== "") {
            const sub = ["Vanzari", "Productie", "Proiectare", "DTP", "Aprovizionare"];
            sub.forEach(s => {
                try { $os.mkdirAll(pathNas + "\\" + s, 0o777); } catch(e) {}
                try { $os.mkdirAll(pathDrive + "\\" + s, 0o777); } catch(e) {}
            });
        }

        // 4. Update DB
        $app.db()
            .newQuery("UPDATE comenzi SET path_nas={:nas}, path_drive={:drive} WHERE id={:id}")
            .bind({ nas: pathNas, drive: pathDrive, id: record.id })
            .execute();
            
        console.log("[FolderBot] ✅ Foldere procesate (Update/Regenerare).");
    } catch (critical) { console.log("[FolderBot] ❌ Err Update: " + critical); }
    try { e.next(); } catch(n) {}
}, "comenzi");