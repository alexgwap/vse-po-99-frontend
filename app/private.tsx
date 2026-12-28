"use client";
import Admin from "./admin";
import { useEffect } from "react";
import { Account, Login } from "./account";
import Work from "./work";
import { Tracking } from "./order";
import { useRead } from "./ui";
import type { S, Profile, Home } from "./core";
export default function Private({ kind, id }: { kind: string; id: string }) {
  const user = useRead<Profile>(kind === "orders" ? "" : "/users/me", 0, 15000);
  const profile = user.data;
  const allowed = profile && profile.role !== "CUSTOMER";
  const pref = useRead<S["PreferencesSchema"]>(
    allowed ? "/me/preferences" : "",
  );
  const home = useRead<Home>(allowed ? "/home" : "");
  useEffect(() => {
    const check = () => user.reload();
    window.addEventListener("session-check", check);
    window.addEventListener("focus", check);
    return () => {
      window.removeEventListener("session-check", check);
      window.removeEventListener("focus", check);
    };
  });
  if (kind === "orders") return <Tracking id={id} />;
  if (
    kind === "confirmation" ||
    kind === "reset" ||
    user.code === 401 ||
    user.code === 403
  )
    return (
      <Login
        kind={kind}
        id={id}
        staff={kind === "work" || kind === "admin"}
      />
    );
  if (kind === "admin" && profile?.role === "ADMIN")
    return <Admin profile={profile} />;
  if (profile && kind === "account")
    return <Account user={profile} reload={user.reload} />;
  if (kind === "work" && allowed && pref.data && home.data)
    return (
      <Work
        key={profile.id + profile.role}
        profile={profile}
        pref={pref.data}
        home={home.data}
      />
    );
  const staff = kind === "work" || kind === "admin";
  const forbidden =
    profile &&
    (kind === "work"
      ? profile.role === "CUSTOMER"
      : kind === "admin"
        ? profile.role !== "ADMIN"
        : false);
  return (
    <main className={"private-state" + (staff ? " work" : "")}>
      <div className="state-card">
        {forbidden ? (
          <>
            <h1>Недостаточно прав</h1>
            <p>
              {kind === "admin"
                ? "Раздел доступен только администраторам."
                : "Рабочие очереди доступны только сотрудникам."}
            </p>
            <div className="bar">
              {kind === "admin" && profile.role !== "CUSTOMER" && (
                <a className="btn primary" href="/work">
                  На рабочее место
                </a>
              )}
              <a className="btn" href="/account">
                Личный кабинет
              </a>
              <a className="btn" href="/">
                В меню
              </a>
            </div>
          </>
        ) : (
          <>
            {user.feedback}
            {pref.feedback}
            {home.feedback}
          </>
        )}
      </div>
    </main>
  );
}
