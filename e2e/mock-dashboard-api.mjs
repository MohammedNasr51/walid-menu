import { createServer } from "node:http";

const user = { name: "Owner E2E", email: "owner@test.example", role: "owner", isSuperAdmin: true };
const json = (response, status, body, headers = {}) => {
  response.writeHead(status, { "content-type": "application/json", ...headers });
  response.end(JSON.stringify(body));
};

createServer(async (request, response) => {
  const path = new URL(request.url ?? "/", "http://127.0.0.1:4175").pathname;
  if (path === "/api/health") return json(response, 200, { ok: true });
  if (path === "/api/auth/login" && request.method === "POST") {
    return json(response, 200, { user }, {
      "set-cookie": "menu_session=e2e-session; Path=/; HttpOnly; SameSite=Lax",
    });
  }
  if (path === "/api/auth/me") {
    const signedIn = (request.headers.cookie ?? "").includes("menu_session=e2e-session");
    return json(response, signedIn ? 200 : 401, signedIn ? { user } : { message: "Not logged in" });
  }
  return json(response, 503, { message: "Test API intentionally omits dashboard data" });
}).listen(4175, "127.0.0.1");
