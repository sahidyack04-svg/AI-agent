// Minimal dependency-free test runner — no jest/vitest, just node:assert and
// plain async functions, run through tsx so the project's existing "@/..."
// path aliases and TypeScript work without a separate build step.
import "dotenv/config";
import * as pureLogic from "./tests/pure-logic.test";
import * as overdueTasks from "./tests/overdue-tasks.test";
import * as weeklyProgress from "./tests/weekly-progress.test";
import * as studyRecommendation from "./tests/study-recommendation.test";
import * as memoryRelevance from "./tests/memory-relevance.test";
import * as memoryCrud from "./tests/memory-crud.test";
import * as aiToolsValidation from "./tests/ai-tools-validation.test";
import * as goalCompletion from "./tests/goal-completion.test";
import * as dailyPlanner from "./tests/daily-planner.test";
import * as goalCrud from "./tests/goal-crud.test";
import * as taskDependencies from "./tests/task-dependencies.test";
import * as multiUserIsolation from "./tests/multi-user-isolation.test";
import * as sessionSecurity from "./tests/session-security.test";
import * as mistakeNotebook from "./tests/mistake-notebook.test";
import * as academicToolsIsolation from "./tests/academic-tools-isolation.test";
import * as phase32Reliability from "./tests/phase32-reliability.test";
import * as memoryImportanceProtection from "./tests/memory-importance-protection.test";
import * as adaptivePrompt from "./tests/adaptive-prompt.test";
import * as authErrorMessage from "./tests/auth-error-message.test";
import * as streaks from "./tests/streaks.test";
import * as leaderboard from "./tests/leaderboard.test";
import * as realtimeSessionConfig from "./tests/realtime-session-config.test";
import * as realtimeToolRelay from "./tests/realtime-tool-relay.test";
import * as realtimeTokenMint from "./tests/realtime-token-mint.test";
import * as realtimeSettingsDefault from "./tests/realtime-settings-default.test";
import * as whatsappAutoReply from "./tests/whatsapp-auto-reply.test";
import * as whatsappZeroSpend from "./tests/whatsapp-zero-spend.test";
import * as reminderTimezone from "./tests/reminder-timezone.test";
import * as intelligenceGraph from "./tests/intelligence-graph.test";
import * as projectMentor from "./tests/project-mentor.test";
import * as knowledgeStudio from "./tests/knowledge-studio.test";
import * as locationIntelligence from "./tests/location-intelligence.test";
import * as focusSessions from "./tests/focus-sessions.test";
import * as decisions from "./tests/decisions.test";
import * as weeklyReview from "./tests/weekly-review.test";
import * as skills from "./tests/skills.test";
import * as suggestedActions from "./tests/suggested-actions.test";
import * as dailyBriefing from "./tests/daily-briefing.test";
import * as seasonalThemes from "./tests/seasonal-themes.test";
import { setupTestUsers, teardownTestUsers } from "./tests/testUsers";

type TestFn = () => void | Promise<void>;
let pass = 0;
let fail = 0;
const failures: { name: string; error: unknown }[] = [];

const harness = {
  test(name: string, fn: TestFn) {
    // Queued and run sequentially below so async DB tests don't race each other.
    queue.push({ name, fn });
  },
};
const queue: { name: string; fn: TestFn }[] = [];

async function main() {
  await setupTestUsers();

  pureLogic.run(harness);
  overdueTasks.run(harness);
  weeklyProgress.run(harness);
  studyRecommendation.run(harness);
  memoryRelevance.run(harness);
  memoryCrud.run(harness);
  aiToolsValidation.run(harness);
  goalCompletion.run(harness);
  dailyPlanner.run(harness);
  goalCrud.run(harness);
  taskDependencies.run(harness);
  multiUserIsolation.run(harness);
  sessionSecurity.run(harness);
  mistakeNotebook.run(harness);
  academicToolsIsolation.run(harness);
  phase32Reliability.run(harness);
  memoryImportanceProtection.run(harness);
  adaptivePrompt.run(harness);
  authErrorMessage.run(harness);
  streaks.run(harness);
  leaderboard.run(harness);
  realtimeSessionConfig.run(harness);
  realtimeToolRelay.run(harness);
  realtimeTokenMint.run(harness);
  realtimeSettingsDefault.run(harness);
  whatsappAutoReply.run(harness);
  whatsappZeroSpend.run(harness);
  reminderTimezone.run(harness);
  intelligenceGraph.run(harness);
  projectMentor.run(harness);
  knowledgeStudio.run(harness);
  locationIntelligence.run(harness);
  focusSessions.run(harness);
  decisions.run(harness);
  weeklyReview.run(harness);
  skills.run(harness);
  suggestedActions.run(harness);
  dailyBriefing.run(harness);
  seasonalThemes.run(harness);

  for (const { name, fn } of queue) {
    try {
      await fn();
      pass++;
      console.log(`  ✓ ${name}`);
    } catch (err) {
      fail++;
      failures.push({ name, error: err });
      console.log(`  ✗ ${name}`);
    }
  }

  await teardownTestUsers();

  console.log(`\n${pass} passed, ${fail} failed`);
  if (failures.length) {
    console.log("\nFailures:");
    for (const f of failures) {
      console.log(`\n--- ${f.name} ---`);
      console.log(f.error instanceof Error ? f.error.message : f.error);
    }
    process.exit(1);
  }
}

main();
