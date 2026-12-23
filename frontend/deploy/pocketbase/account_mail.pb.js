// Optional PocketBase 0.40.x extension. Install manually in the instance's pb_hooks.
// PocketBase evaluates hook handlers in separate JS contexts.
routerAdd("GET", "/api/vertex-account-mail", (e) => {
  const c = e.app.findCollectionByNameOrId("users");
  const enabled = e.app.settings().smtp.enabled && c.resetPasswordTemplate.body.includes("vertex-account-mail:on");
  e.response.header().set("Cache-Control", "no-store");
  return e.json(200, { policy: 1, enabled });
});

onRecordRequestPasswordResetRequest((e) => {
  if (!e.app.settings().smtp.enabled || !e.collection.resetPasswordTemplate.body.includes("vertex-account-mail:on")
      || !e.record || !e.record.verified()) return e.noContent(204);
  return e.next();
}, "users");

onRecordConfirmPasswordResetRequest((e) => {
  if (!e.app.settings().smtp.enabled || !e.collection.resetPasswordTemplate.body.includes("vertex-account-mail:on")
      || !e.record || !e.record.verified()) throw new BadRequestError("Resetare indisponibilă.");
  return e.next();
}, "users");

onRecordRequestVerificationRequest((e) => {
  if (!e.app.settings().smtp.enabled || !e.collection.resetPasswordTemplate.body.includes("vertex-account-mail:on")
      || !e.auth || !e.record || e.auth.collection().name !== "users" || e.auth.id !== e.record.id) return e.noContent(204);
  return e.next();
}, "users");

onRecordRequestEmailChangeRequest((e) => {
  if (!e.app.settings().smtp.enabled || !e.collection.resetPasswordTemplate.body.includes("vertex-account-mail:on"))
    throw new BadRequestError("Serviciul de e-mail este oprit.");
  return e.next();
}, "users");

onRecordConfirmVerificationRequest((e) => {
  if (!e.app.settings().smtp.enabled || !e.collection.resetPasswordTemplate.body.includes("vertex-account-mail:on"))
    throw new BadRequestError("Serviciul de e-mail este oprit.");
  return e.next();
}, "users");

onRecordConfirmEmailChangeRequest((e) => {
  if (!e.app.settings().smtp.enabled || !e.collection.resetPasswordTemplate.body.includes("vertex-account-mail:on"))
    throw new BadRequestError("Serviciul de e-mail este oprit.");
  return e.next();
}, "users");
