import { deploymentIssues } from "../src/lib/deployment-config";
const issues = deploymentIssues(process.env);
if (issues.length) {
  console.error(
    "Deployment configuration is incomplete:\n" +
      issues.map((issue) => `- ${issue}`).join("\n"),
  );
  process.exitCode = 1;
} else
  console.log(
    "Deployment environment checks passed. Verify hosted services using VERCEL-DEPLOYMENT.md.",
  );
