import React from "react";
import { render, screen, fireEvent } from "@testing-library/react-native";
import RewardDebugScreen from "../src/screens/RewardDebugScreen";

jest.mock("../src/components/SolarBackdrop", () => ({ __esModule: true, default: ({ children }) => children }));
jest.mock("../src/components/RewardWash", () => ({ __esModule: true, default: () => null }));
jest.mock("../src/components/RewardCeremony", () => {
  const { Text } = require("react-native");
  return {
    __esModule: true,
    default: ({ onComplete, onFinished }) => (
      <Text
        onPress={async () => {
          const result = await onComplete();
          onFinished(result);
        }}
      >
        ceremony
      </Text>
    ),
  };
});

describe("RewardDebugScreen", () => {
  it("shows the finished-session screen and goes back on Continue", async () => {
    const navigation = { goBack: jest.fn() };
    await render(<RewardDebugScreen navigation={navigation} route={{ params: { everything: true } }} />);

    await fireEvent.press(screen.getByText("ceremony"));

    expect(navigation.goBack).toHaveBeenCalled();
  });
});
