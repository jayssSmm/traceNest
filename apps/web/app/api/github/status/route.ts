export async function GET() {
  return Response.json({
    configured:
      Boolean(process.env.GITHUB_APP_ID) &&
      Boolean(process.env.GITHUB_APP_PRIVATE_KEY || process.env.GITHUB_APP_PRIVATE_KEY_PATH),
  });
}
