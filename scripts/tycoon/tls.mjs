// Windows loopback test only. The short-lived certificate never enters a trust store or file.
import { execFileSync } from "node:child_process";
import https from "node:https";
import http from "node:http";
export async function tlsLab() {
  const pfx = Buffer.from(
    execFileSync(
      "pwsh.exe",
      [
        "-NoProfile",
        "-NonInteractive",
        "-Command",
        `
 $rsa=[System.Security.Cryptography.RSA]::Create(2048)
 $req=[System.Security.Cryptography.X509Certificates.CertificateRequest]::new('CN=localhost',$rsa,[System.Security.Cryptography.HashAlgorithmName]::SHA256,[System.Security.Cryptography.RSASignaturePadding]::Pkcs1)
 $now=[DateTimeOffset]::UtcNow
 $cert=$req.CreateSelfSigned($now.AddMinutes(-2),$now.AddMinutes(20))
 [Convert]::ToBase64String($cert.Export([System.Security.Cryptography.X509Certificates.X509ContentType]::Pkcs12))
 $cert.Dispose()
 $rsa.Dispose()
 `,
      ],
      { windowsHide: true, encoding: "utf8" },
    ).trim(),
    "base64",
  );
  const server = https.createServer({ pfx }, (req, res) => {
    if (
      req.headers.host !== "localhost:3526" ||
      !/^\/(tycoon|_next\/static|elarcagame)(\/|$|\?)/.test(req.url) ||
      (req.headers.origin && req.headers.origin !== "https://localhost:3526")
    ) {
      res.writeHead(403).end();
      return;
    }
    const headers = { ...req.headers, host: "localhost:3525" };
    if (headers.origin) headers.origin = "http://localhost:3525";
    const upstream = http.request(
      {
        host: "127.0.0.1",
        port: 3525,
        path: req.url,
        method: req.method,
        headers,
      },
      (r) => {
        res.writeHead(r.statusCode, r.headers);
        r.pipe(res);
      },
    );
    upstream.on("error", () => res.writeHead(502).end());
    req.pipe(upstream);
  });
  await new Promise((resolve, reject) =>
    server.once("error", reject).listen(3526, "127.0.0.1", resolve),
  );
  return server;
}
