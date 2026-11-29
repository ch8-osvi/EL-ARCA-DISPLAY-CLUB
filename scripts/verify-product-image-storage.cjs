// Read-only connection check. Credentials are supplied via hidden stdin, never files.
const { S3Client, HeadBucketCommand } = require("@aws-sdk/client-s3");
const readline = require("node:readline");
if (process.stdin.isTTY) process.stdin.setRawMode(true);
console.log(
  "Esperando credenciales por entrada oculta para comprobar conexión S3.",
);
const input = readline.createInterface({
  input: process.stdin,
  terminal: false,
});
input.once("line", async (line) => {
  input.close();
  if (process.stdin.isTTY) process.stdin.setRawMode(false);
  try {
    const credentials = JSON.parse(line);
    const client = new S3Client({
      region: "us-east-2",
      credentials,
      maxAttempts: 1,
    });
    const result = await client.send(
      new HeadBucketCommand({ Bucket: "osw-next-ecommerce" }),
      { abortSignal: AbortSignal.timeout(15000) },
    );
    console.log(
      "S3: conexión autenticada correcta; región",
      result.BucketRegion || "us-east-2",
    );
  } catch (error) {
    console.error("S3: conexión no verificada", {
      name: error.name,
      status: error.$metadata?.httpStatusCode,
    });
    process.exitCode = 1;
  }
});
