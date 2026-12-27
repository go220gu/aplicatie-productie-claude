# Vertex 1.0 – ghid de instalare

Vertex se instalează pe **un singur calculator** din firmă, care devine server. Colegii folosesc aplicația din browser, prin rețeaua locală, de pe calculatoare, tablete sau telefoane. Internetul nu este necesar nici la instalare, nici la lucru.

## Ce calculator alegi

- Windows 10/11 sau Windows Server 2016+, pe 64 de biți (există și varianta pentru Linux).
- 4 GB de memorie, recomandat 8 GB; 10 GB liberi, preferabil pe SSD.
- Să rămână pornit în timpul programului: din setările Windows, oprește trecerea automată în repaus.
- Ideal, conectat prin cablu, cu o adresă IP rezervată în router, ca adresa aplicației să nu se schimbe.

## Instalare pe Windows

1. Pornește `Vertex-1.0.0-Setup.exe` și acceptă drepturile de administrator. Programul nu este încă semnat cu un certificat comercial, de aceea Windows poate afișa „Editor necunoscut”: alege **Mai multe informații**, apoi **Executare**. Poți compara amprenta fișierului cu `SHA256SUMS.txt`.
2. La final se deschide pagina de configurare: datele firmei, modulele folosite, departamentele și contul de administrator.
3. Ultima pagină arată adresa pentru colegi, de forma `http://192.168.1.20:8080`.

Aplicația pornește singură odată cu calculatorul, chiar dacă nu se autentifică nimeni în Windows.

**Colegii nu pot deschide adresa?** Rețeaua serverului trebuie să fie marcată „Privată” în Windows (Setări, Rețea și internet). Pe rețele „Publice” accesul rămâne blocat intenționat.

## Instalare pe Linux

```bash
tar xzf Vertex-1.0.0-linux-x64.tar.gz
```

```bash
sudo ./vertex/instaleaza.sh
```

Scriptul afișează adresa și **codul de instalare**, cerut când configurezi de pe alt calculator. Pentru o probă fără instalare, rulează `./vertex/porneste.sh`.

## Date demonstrative

La ultimul pas poți cere date fictive: clienți, cereri, comenzi și opt conturi cu roluri diferite. Folosește-le numai pe o instalare de probă.

## Copii de siguranță

Se fac automat în fiecare noapte; dacă serverul era oprit, după pornire. Le găsești în aplicație la **Administrare, Instalare și copii**. Alege acolo și un al doilea loc de păstrare, pe alt disc: o copie de pe același disc nu ajută dacă discul se strică.

Copiile conțin toate datele firmei, necriptate. Păstrează-le ca pe orice document confidențial.

## Mutarea pe alt calculator sau pe un server extern

Același kit se folosește pe un calculator mai puternic, pe serverul firmei sau pe unul închiriat:

1. Descarcă o copie de siguranță din instalarea veche și oprește-o.
2. Instalează Vertex pe noul server.
3. Pe prima pagină de configurare alege **Am o copie de siguranță** și indică fișierul.
4. Comunică noua adresă colegilor.

La un moment dat trebuie să fie folosită o singură instalare; două servere cu aceleași date nu se sincronizează. Pentru acces din afara firmei folosește un VPN sau un proxy cu HTTPS. Nu deschide portul aplicației direct în internet.

## Actualizare

În **Administrare, Instalare și copii**, alege fișierul `.vertex` primit. Aplicația verifică semnătura, face o copie, instalează și repornește. Dacă versiunea nouă nu pornește, revine singură la cea veche, cu datele dinainte.

## Licență

Primele 60 de zile sunt de evaluare. Licența este un fișier încărcat în aceeași pagină, verificat fără internet. După expirare **aplicația și datele rămân accesibile**; se opresc doar actualizările noi.

## Camera telefonului

Scanarea codurilor cu telefonul cere o conexiune sigură. În **Instalare și copii**, la „Camera telefonului pentru scanare”, găsești certificatul și adresa `https`.

## Când ceva nu merge

| | Windows | Linux |
|---|---|---|
| Date, copii, jurnal | `C:\ProgramData\Vertex` | `/var/lib/vertex` |
| Aplicația | `C:\Program Files\Vertex` | `/opt/vertex` |
| Pornire/oprire | Programator de activități, „Vertex” | `systemctl restart vertex` |

Parola de administrator uitată se schimbă numai de pe server. Oprește aplicația, apoi, dintr-o fereastră cu drepturi de administrator:

```bash
cd "C:\Program Files\Vertex"
node.exe porneste.mjs opreste
node.exe porneste.mjs parola nume.utilizator ParolaNoua
```

Pornește apoi din nou calculatorul sau activitatea „Vertex”. Pe Linux:

```bash
sudo systemctl stop vertex
sudo -u vertex /opt/vertex/node /opt/vertex/porneste.mjs parola nume.utilizator ParolaNoua
sudo systemctl start vertex
```

 Jurnalul pentru suport se află în `jurnale\vertex.log`; nu conține parole.

Dezinstalarea păstrează datele și copiile. Șterge dosarul de date numai după ce ai o copie în altă parte.
