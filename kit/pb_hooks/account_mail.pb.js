/// <reference path="../pb_data/types.d.ts" />
// Adresele de e-mail sunt private; le vede numai titularul contului.
onRecordEnrich((e) => {
  const viewer = e.requestInfo.auth;
  if (!e.requestInfo.hasSuperuserAuth() && !(viewer && viewer.collection().name === "users" && viewer.id === e.record.id)) e.record.hide("email");
  return e.next();
}, "users");
onRecordCreateRequest((e) => { if (!e.hasSuperuserAuth()) e.record.set("emailVisibility", false); return e.next(); }, "users");
onRecordUpdateRequest((e) => { if (!e.hasSuperuserAuth()) e.record.set("emailVisibility", false); return e.next(); }, "users");

// Verificarea și recuperarea se fac cu coduri (cont.pb.js); linkurile implicite ale bazei rămân închise.
onRecordRequestPasswordResetRequest((e) => e.noContent(204), "users");
onRecordRequestVerificationRequest((e) => e.noContent(204), "users");
onRecordRequestEmailChangeRequest((e) => { throw new BadRequestError("Folosește codul din Contul meu."); }, "users");
onRecordConfirmPasswordResetRequest((e) => { throw new BadRequestError("Resetare indisponibilă."); }, "users");
onRecordConfirmVerificationRequest((e) => { throw new BadRequestError("Link indisponibil."); }, "users");
onRecordConfirmEmailChangeRequest((e) => { throw new BadRequestError("Link indisponibil."); }, "users");
