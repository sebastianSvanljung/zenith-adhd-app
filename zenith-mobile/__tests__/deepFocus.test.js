const mockRequireOptionalNativeModule = jest.fn();

jest.mock("expo", () => ({ requireOptionalNativeModule: mockRequireOptionalNativeModule }));

function loadService(nativeModule) {
  mockRequireOptionalNativeModule.mockReturnValue(nativeModule);
  let service;
  jest.isolateModules(() => {
    service = require("../src/services/deepFocus");
  });
  return service;
}

describe("deepFocus without the native module", () => {
  const service = loadService(null);

  it("reports itself unavailable and never claims to block", async () => {
    expect(service.isDeepFocusAvailable()).toBe(false);
    expect(service.getPermissionStatus()).toBe("unavailable");
    expect(await service.requestPermission()).toBe("unavailable");
    expect(service.blockChosenApps(Date.now() + 60000)).toBe(false);
    expect(service.isBlocking()).toBe(false);
    expect(await service.chooseApps()).toEqual({ apps: 0, categories: 0, websites: 0 });
    expect(() => service.unblockApps()).not.toThrow();
  });
});

describe("deepFocus with the native module", () => {
  it("answers with the current status when the permission prompt is refused", async () => {
    jest.spyOn(console, "warn").mockImplementation(() => {});
    const service = loadService({
      requestAuthorization: jest.fn().mockRejectedValue(new Error("refused")),
      authorizationStatus: jest.fn(() => "denied"),
    });

    expect(await service.requestPermission()).toBe("denied");
    console.warn.mockRestore();
  });

  it("passes block and unblock through to the native side", () => {
    const nativeModule = { blockChosenApps: jest.fn(() => true), unblockApps: jest.fn() };
    const service = loadService(nativeModule);

    expect(service.blockChosenApps(1796475600000)).toBe(true);
    expect(nativeModule.blockChosenApps).toHaveBeenCalledWith(1796475600000);
    service.unblockApps();
    expect(nativeModule.unblockApps).toHaveBeenCalledTimes(1);
  });
});

describe("describeSelection", () => {
  const { describeSelection } = loadService(null);

  it("leaves out kinds with nothing chosen and uses singular words", () => {
    expect(describeSelection({ apps: 3, categories: 1, websites: 0 })).toBe("3 apps, 1 category");
    expect(describeSelection({ apps: 1, categories: 0, websites: 2 })).toBe("1 app, 2 websites");
  });

  it("says so when nothing is chosen", () => {
    expect(describeSelection({ apps: 0, categories: 0, websites: 0 })).toBe("Nothing chosen yet");
  });
});
