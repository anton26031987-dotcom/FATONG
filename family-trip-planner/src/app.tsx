import { PropsWithChildren } from "react";
import { useEffect } from "react";
import { runStartupMaintenance } from "@/services/startup/startupMaintenance";
import { useSessionStore } from "@/store/sessionStore";
import "./styles/tokens.scss";
import "./app.scss";

export default function App({ children }: PropsWithChildren) {
  const repository = useSessionStore((state) => state.repository);

  useEffect(() => {
    void runStartupMaintenance(repository).catch((error) => {
      console.warn("Startup maintenance failed.", error);
    });
  }, [repository]);

  return children;
}
