import { renderHook, act } from "@testing-library/react-native";
import { TaskProvider, useTasks } from "../src/context/TaskContext";
import { createTask } from "../src/services/api";

const mockUserContext = {
  user:                   { id: 1, external_id: "user_test" },
  fetchUser:              jest.fn(() => Promise.resolve()),
  refreshToken:           jest.fn(() => Promise.resolve()),
  markAchievementsUnseen: jest.fn(),
};
const mockTurnOn = jest.fn();

jest.mock("../src/context/UserContext", () => ({ useUser: () => mockUserContext }));
jest.mock("../src/services/api", () => ({
  fetchTasks: jest.fn(() => Promise.resolve({ data: [] })),
  createTask: jest.fn(),
}));
jest.mock("../src/hooks/useDeepFocus", () => ({ useDeepFocus: () => ({ turnOn: mockTurnOn }) }));
jest.mock("../src/services/liveActivity", () => ({ beginSessionActivity: jest.fn(), endSessionActivity: jest.fn() }));
jest.mock("../src/services/notifications", () => ({ scheduleSessionCompleteNotification: jest.fn(), cancelSessionCompleteNotification: jest.fn() }));
jest.mock("../src/utils/reviewPrompt", () => ({ recordSessionCompleted: jest.fn(), maybeRequestReview: jest.fn() }));

const SESSION = { taskName: "Report", durationMinutes: 30, skillName: "Learning" };

async function start(extra) {
  const { result } = await renderHook(() => useTasks(), { wrapper: TaskProvider });
  await act(async () => {
    await result.current.handleCreateTask({ ...SESSION, ...extra }).catch(() => {});
  });
}

beforeEach(() => {
  jest.clearAllMocks();
  createTask.mockResolvedValue({ data: { id: 42 } });
});

describe("starting a session with Deep Focus", () => {
  it("turns blocking on for the session the server created", async () => {
    await start({ isDeepFocus: true });

    expect(mockTurnOn).toHaveBeenCalledWith(42);
  });

  it("leaves it alone for an ordinary session", async () => {
    await start({ isDeepFocus: false });

    expect(mockTurnOn).not.toHaveBeenCalled();
  });

  it("blocks nothing when the server refuses the session", async () => {
    createTask.mockRejectedValue(new Error("refused"));
    await start({ isDeepFocus: true });

    expect(mockTurnOn).not.toHaveBeenCalled();
  });
});
