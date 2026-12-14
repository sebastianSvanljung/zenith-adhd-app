const mockIsRunningInExpoGo = jest.fn();

jest.mock("expo", () => ({
  requireOptionalNativeModule: () => null,
  isRunningInExpoGo: mockIsRunningInExpoGo,
}));
jest.mock("react-native", () => ({ AppState: { addEventListener: jest.fn() } }));

function loadService(inExpoGo) {
  mockIsRunningInExpoGo.mockReturnValue(inExpoGo);
  let service;
  jest.isolateModules(() => {
    service = require("../src/services/deepFocus");
  });
  return service;
}

describe("the Deep Focus preview", () => {
  it("stands in inside Expo Go, so the screens can be seen", async () => {
    const service = loadService(true);

    expect(service.isDeepFocusAvailable()).toBe(true);
    expect(await service.requestPermission()).toBe("approved");
    expect(await service.chooseApps()).toEqual({ apps: 3, categories: 1, websites: 0 });
  });

  it("is not used by a real build that is missing the native code", () => {
    expect(loadService(false).isDeepFocusAvailable()).toBe(false);
  });
});
