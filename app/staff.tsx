"use client";
import { roles, type Profile } from "./core";
import { Logout } from "./ui";
export function WorkTop({
  profile,
  section = "work",
}: {
  profile?: Profile;
  section?: "work" | "admin";
}) {
  const name = [profile?.first_name, profile?.last_name]
    .filter(Boolean)
    .join(" ");
  return (
    <div className="work-top">
      <a
        className="work-brand"
        href="/work"
        aria-label="Всё по 99 — рабочее место"
      >
        <span className="work-mark" aria-hidden="true">
          99
        </span>
        <span className="work-brand-text">
          <small>Всё по 99</small>
          Рабочее место
        </span>
      </a>
      <div className="work-identity">
        {profile && (
          <span className="work-who">
            {name && <span className="work-name">{name}</span>}
            <span className="role-chip">
              {roles[profile.role] || profile.role}
            </span>
          </span>
        )}
        {section === "admin" ? (
          <a className="work-link" href="/work">
            ← Очереди
          </a>
        ) : (
          profile?.role === "ADMIN" && (
            <a className="work-link" href="/admin">
              Управление
            </a>
          )
        )}
        <a className="work-link" href="/account">
          Кабинет покупателя
        </a>
        <Logout redirect="/work" className="work-logout" label="Выйти" />
      </div>
    </div>
  );
}
