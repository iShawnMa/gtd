import { StoreProvider } from "@/store/store";
import { AppShell } from "@/components/AppShell";
import { LoginGate } from "@/components/LoginGate";

export default function Home() {
  return (
    <LoginGate>
      <StoreProvider>
        <AppShell />
      </StoreProvider>
    </LoginGate>
  );
}
