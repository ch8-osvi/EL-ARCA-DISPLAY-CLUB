module.exports = async () => {
  const response = await fetch("http://localhost:3102/__audit_shutdown", {
    method: "POST",
    signal: AbortSignal.timeout(15000),
  });
  if (!response.ok)
    throw Error(
      "Temporary QA database cleanup failed: HTTP " + response.status,
    );
};
