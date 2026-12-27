import { useCallback, useEffect, useRef } from "react";
import { useRouter } from "next/router";

import TraceXIntro from "@/components/intro/TraceXIntro";
import { useAuth } from "@/lib/AuthContext";

export default function Index() {
  const router = useRouter();
  const { user, loading } = useAuth();
  const navigatedRef = useRef(false);

  const handleComplete = useCallback(() => {
    if (navigatedRef.current) return;
    navigatedRef.current = true;
    void router.replace(user ? "/home" : "/signup");
  }, [router, user]);

  useEffect(() => {
    navigatedRef.current = false;
    return () => {
      navigatedRef.current = true;
    };
  }, []);

  return <TraceXIntro onComplete={handleComplete} readyToExit={!loading} />;
}
