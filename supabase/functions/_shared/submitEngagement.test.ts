import { submitEngagement } from "./submitEngagement.ts";
const check = (value: unknown) => {
  if (!value) throw new Error("Assertion failed");
};
function fixture() {
  const events: string[] = [];
  const steps = {
    save: async () => {
      events.push("save");
      return { id: "task" };
    },
    reserve: async () => {
      events.push("reserve");
      return "key";
    },
    markUncertain: async () => {
      events.push("uncertain");
    },
    post: async (body: string) => {
      check(body.endsWith("<!-- gitpick:key -->"));
      events.push("post");
      return {
        commentId: "1",
        url: "https://github.com/o/r/issues/1#issuecomment-1",
      };
    },
    confirm: async () => {
      events.push("confirm");
    },
  };
  return { events, steps };
}
Deno.test("submission saves and reserves before posting, then confirms", async () => {
  const { events, steps } = fixture();
  const result = await submitEngagement(steps, "Hello");
  check(events.join(",") === "save,reserve,uncertain,post,confirm");
  check(!result.trackingPending);
});
Deno.test("a duplicate or quota rejection never calls GitHub", async () => {
  const { events, steps } = fixture();
  steps.reserve = async () => {
    throw new Error("duplicate");
  };
  try {
    await submitEngagement(steps, "Hello");
    throw new Error("expected failure");
  } catch (error) {
    check((error as Error).message === "duplicate");
  }
  check(events.join(",") === "save");
});
Deno.test("a timed-out GitHub write remains uncertain and is never retried", async () => {
  const { events, steps } = fixture();
  steps.post = async () => {
    events.push("post");
    throw new Error("timeout");
  };
  try {
    await submitEngagement(steps, "Hello");
    throw new Error("expected failure");
  } catch (error) {
    check((error as Error).message === "timeout");
  }
  check(events.join(",") === "save,reserve,uncertain,post");
});
Deno.test("successful comment plus failed tracking is returned as recoverable success", async () => {
  const { steps } = fixture();
  steps.confirm = async () => {
    throw new Error("database unavailable");
  };
  const result = await submitEngagement(steps, "Hello");
  check(result.commentId === "1" && result.trackingPending);
});
