const mockFlush = jest.fn().mockResolvedValue(undefined);
const mockCaptureException = jest.fn();
jest.mock("posthog-node", () => ({
  PostHog: jest.fn(() => ({ capture: jest.fn(), identify: jest.fn(), captureException: mockCaptureException, flush: mockFlush })),
}));

const originalEnvironment = { ...process.env };
let fetchSpy;

function loadAnalytics(settings) {
  process.env = { ...originalEnvironment, POSTHOG_API_KEY: "test-project-key", ...settings };
  let analytics;
  jest.isolateModules(() => { analytics = require("../analytics.js"); });
  return analytics;
}

const CONFIGURED = { POSTHOG_PERSONAL_API_KEY: "test-personal-key", POSTHOG_PROJECT_ID: "123" };

beforeEach(() => {
  mockFlush.mockClear();
  mockCaptureException.mockClear();
  fetchSpy = jest.spyOn(global, "fetch").mockResolvedValue({ ok: true, status: 202 });
});

afterEach(() => {
  jest.restoreAllMocks();
  process.env = originalEnvironment;
});

describe("deletePerson", () => {
  it("asks PostHog to delete the person and their events", async () => {
    await loadAnalytics(CONFIGURED).deletePerson("user_gone");

    const [address, request] = fetchSpy.mock.calls[0];
    expect(address).toBe("https://eu.posthog.com/api/projects/123/persons/bulk_delete/");
    expect(request.method).toBe("POST");
    expect(request.headers.Authorization).toBe("Bearer test-personal-key");
    expect(JSON.parse(request.body)).toEqual({ distinct_ids: ["user_gone"], delete_events: true });
  });

  it("sends what is still queued before asking", async () => {
    await loadAnalytics(CONFIGURED).deletePerson("user_gone");

    expect(mockFlush.mock.invocationCallOrder[0]).toBeLessThan(fetchSpy.mock.invocationCallOrder[0]);
  });

  it("does not throw when PostHog refuses, and reports it without the person's ID", async () => {
    jest.spyOn(console, "error").mockImplementation(() => {});
    fetchSpy.mockResolvedValue({ ok: false, status: 403 });

    await expect(loadAnalytics(CONFIGURED).deletePerson("user_gone")).resolves.toBeUndefined();

    expect(mockCaptureException).toHaveBeenCalledTimes(1);
    expect(mockCaptureException.mock.calls[0][1]).toBeUndefined();
  });

  it("does not throw when PostHog cannot be reached", async () => {
    jest.spyOn(console, "error").mockImplementation(() => {});
    fetchSpy.mockRejectedValue(new Error("network down"));

    await expect(loadAnalytics(CONFIGURED).deletePerson("user_gone")).resolves.toBeUndefined();
  });

  it("calls nobody when the key has not been set, and says so", async () => {
    const warning = jest.spyOn(console, "warn").mockImplementation(() => {});

    await loadAnalytics({ POSTHOG_PERSONAL_API_KEY: "", POSTHOG_PROJECT_ID: "" }).deletePerson("user_gone");

    expect(fetchSpy).not.toHaveBeenCalled();
    expect(warning).toHaveBeenCalled();
  });
});
