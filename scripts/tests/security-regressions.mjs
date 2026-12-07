import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { readFile } from "node:fs/promises";
import { sanitizeFieldValue } from "../../artifacts/api-server/src/lib/sanitize.ts";
import { createProjectAccessMiddleware } from "../../artifacts/api-server/src/middlewares/project-access.ts";
import { createUploadAccessMiddleware } from "../../artifacts/api-server/src/middlewares/upload-access.ts";
import { TRUSTED_BRIDGE_INIT_GUARD } from "../../artifacts/api-server/src/lib/security-policy.ts";

const requireFromApi = createRequire(
  new URL("../../artifacts/api-server/package.json", import.meta.url),
);
const express = requireFromApi("express");

const urlCases = [
  ["javascript:alert(1)", "url", ""],
  ["vbscript:msgbox(1)", "url", ""],
  ["data:text/html,<script>alert(1)</script>", "url", ""],
  ["file:///etc/passwd", "url", ""],
  ["java\nscript:alert(1)", "url", ""],
  ["https://example.com/contact", "url", "https://example.com/contact"],
  ["mailto:hello@example.com", "url", "mailto:hello@example.com"],
  ["tel:+15551234567", "url", "tel:+15551234567"],
  ["/about", "url", "/about"],
  ["../images/logo.png", "image", "../images/logo.png"],
  ["javascript:alert(1)", "image", ""],
  [
    "<strong>Welcome</strong><script>alert(1)</script>",
    "richtext",
    "<strong>Welcome</strong>",
  ],
];

for (const [input, type, expected] of urlCases) {
  assert.equal(sanitizeFieldValue(input, type), expected, `${type} sanitization for ${input}`);
}

const apiRoot = new URL("../../artifacts/api-server/src/", import.meta.url);
const [
  contentSource,
  publicContentSource,
  storageSource,
  authSource,
  projectsSource,
  uploadAccessSource,
] = await Promise.all([
  readFile(new URL("routes/content.ts", apiRoot), "utf8"),
  readFile(new URL("routes/public-content.ts", apiRoot), "utf8"),
  readFile(new URL("routes/storage.ts", apiRoot), "utf8"),
  readFile(new URL("middlewares/auth.ts", apiRoot), "utf8"),
  readFile(new URL("routes/projects.ts", apiRoot), "utf8"),
  readFile(new URL("middlewares/upload-access.ts", apiRoot), "utf8"),
]);

// Keep legacy values sanitized on both authenticated and public response paths.
assert.match(contentSource, /sanitizeFieldValue\(f\.value, f\.type\)/);
assert.match(publicContentSource, /sanitizeFieldValue\(f\.value, f\.type\)/);

// Only the configured dashboard may initialize the embedded editor bridge.
assert.match(TRUSTED_BRIDGE_INIT_GUARD, /evt\.source === window\.parent/);
assert.match(TRUSTED_BRIDGE_INIT_GUARD, /evt\.origin === trustedParentOrigin/);
assert.match(publicContentSource, /new URL\(getAppBaseUrl\(\)\)\.origin/);
assert.match(publicContentSource, /if \(\$\{TRUSTED_BRIDGE_INIT_GUARD\}\) \{\s*parentOrigin = evt\.origin;/s);

// Execute the same bridge-init condition embedded in the emitted scanner
// script. Trusted parent messages work; attacker origins, sibling windows,
// and nonce-less messages are rejected.
const bridgeInitAllowed = new Function(
  "evt",
  "window",
  "trustedParentOrigin",
  "msg",
  `return ${TRUSTED_BRIDGE_INIT_GUARD};`,
);
const trustedParent = {};
const trustedWindow = { parent: trustedParent };
assert.equal(
  bridgeInitAllowed(
    { source: trustedParent, origin: "https://dashboard.example" },
    trustedWindow,
    "https://dashboard.example",
    { nonce: "mount-nonce" },
  ),
  true,
);
assert.equal(
  bridgeInitAllowed(
    { source: trustedParent, origin: "https://attacker.example" },
    trustedWindow,
    "https://dashboard.example",
    { nonce: "attacker-nonce" },
  ),
  false,
);
assert.equal(
  bridgeInitAllowed(
    { source: {}, origin: "https://dashboard.example" },
    trustedWindow,
    "https://dashboard.example",
    { nonce: "mount-nonce" },
  ),
  false,
);
assert.equal(
  bridgeInitAllowed(
    { source: trustedParent, origin: "https://dashboard.example" },
    trustedWindow,
    "https://dashboard.example",
    {},
  ),
  false,
);

// Keep the tested middleware factories attached to the real route guards.
assert.match(authSource, /createProjectAccessMiddleware\(/);
assert.match(
  authSource,
  /eq\(projectUsersTable\.projectId, projectId\)[\s\S]*eq\(projectUsersTable\.userId, userId\)/,
);
assert.match(projectsSource, /router\.delete\([\s\S]*?requireProjectAccess\("owner"\)/);
assert.match(contentSource, /router\.delete\([\s\S]*?requireProjectAccess\("admin"\)/);
assert.match(projectsSource, /autoPublish !== undefined && req\.projectRole !== "owner"/);
assert.match(storageSource, /requireAuth,\s*requireUploadAccess,/);

// Exercise the same access middleware used by the API routers through HTTP.
// Membership lookup is scoped to both requested project and authenticated user.
const memberships = [
  { projectId: 17, userId: 4, role: "owner" },
  { projectId: 17, userId: 5, role: "admin" },
  { projectId: 18, userId: 6, role: "owner" },
  { projectId: 17, userId: 7, role: "viewer" },
  { projectId: 17, userId: 8, role: "editor" },
];
const findMembership = async (projectId, userId) =>
  memberships.find((membership) =>
    membership.projectId === projectId && membership.userId === userId,
  );
const projectAccess = createProjectAccessMiddleware(findMembership);
const uploadAccess = createUploadAccessMiddleware(async (projectId, userId) =>
  (await findMembership(projectId, userId))?.role,
);
const app = express();
app.use(express.json());
app.use((req, _res, next) => {
  const userId = Number(req.header("x-test-user-id"));
  if (Number.isInteger(userId) && userId > 0) req.userId = userId;
  next();
});
let deletedProjects = 0;
let uploadUrlsIssued = 0;
app.delete("/api/projects/:projectId", projectAccess("owner"), (_req, res) => {
  deletedProjects += 1;
  res.status(204).end();
});
app.post("/api/storage/uploads/request-url", uploadAccess, (_req, res) => {
  uploadUrlsIssued += 1;
  res.status(201).json({ issued: true });
});

const server = app.listen(0, "127.0.0.1");
await new Promise((resolve, reject) => {
  server.once("listening", resolve);
  server.once("error", reject);
});
try {
  const address = server.address();
  const baseUrl = `http://127.0.0.1:${address.port}`;
  const deleteProject = (userId, projectId) =>
    fetch(`${baseUrl}/api/projects/${projectId}`, {
      method: "DELETE",
      headers: { "x-test-user-id": String(userId) },
    });

  assert.equal((await deleteProject(6, 17)).status, 403, "other-project owner cannot delete this project");
  assert.equal((await deleteProject(5, 17)).status, 403, "admin cannot perform owner-only deletion");
  assert.equal(deletedProjects, 0, "denied deletions do not reach the destructive handler");
  assert.equal((await deleteProject(4, 17)).status, 204, "project owner can delete");
  assert.equal(deletedProjects, 1);

  const requestUpload = (userId, body) =>
    fetch(`${baseUrl}/api/storage/uploads/request-url`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-test-user-id": String(userId),
      },
      body: JSON.stringify(body),
    });
  const validUpload = {
    name: "logo.png",
    size: 1024,
    contentType: "image/png",
    projectId: 17,
  };
  assert.equal((await requestUpload(6, validUpload)).status, 403, "other-project owner cannot mint an upload URL");
  assert.equal((await requestUpload(7, validUpload)).status, 403, "viewer cannot mint an upload URL");
  assert.equal(uploadUrlsIssued, 0, "denied uploads do not reach URL issuance");
  assert.equal((await requestUpload(8, validUpload)).status, 201, "project editor can request an upload URL");
  assert.equal(
    (await requestUpload(8, { ...validUpload, size: 10 * 1024 * 1024 + 1 })).status,
    413,
    "uploads larger than 10 MB are rejected",
  );
  assert.equal(
    (await requestUpload(8, { ...validUpload, contentType: "image/svg+xml" })).status,
    415,
    "SVG uploads are rejected",
  );
  assert.equal(uploadUrlsIssued, 1, "oversized and SVG uploads do not reach URL issuance");
} finally {
  await new Promise((resolve, reject) =>
    server.close((error) => error ? reject(error) : resolve()),
  );
}

// Uploaded objects must not become active same-origin documents.
assert.match(uploadAccessSource, /image\/avif/);
assert.doesNotMatch(uploadAccessSource, /image\/svg\+xml/);
assert.match(storageSource, /Content-Security-Policy/);
assert.match(storageSource, /sandbox; default-src 'none'/);

console.log(
  `Passed ${urlCases.length} content checks, bridge origin/nonce cases, and request-level project/storage authorization checks`,
);
