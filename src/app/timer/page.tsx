import { LoginGate } from "@/components/LoginGate";
import { PomodoroPage } from "@/components/pomodoro/PomodoroPage";

export default function TimerPage() {
  return (
    <LoginGate>
      <PomodoroPage />
    </LoginGate>
  );
}