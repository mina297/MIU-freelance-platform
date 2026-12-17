import {
  Activity,
  BriefcaseBusiness,
  Building2,
  ClipboardCheck,
  Globe,
  LayoutDashboard,
  Settings,
  ShieldCheck,
  Users,
  Wallet,
} from "lucide-react";

/** Super Admin sections: [id, label, icon]. The first five are primary in the
 * application navigation; the rest sit in its "More navigation" menu. */
export const adminDashboardSections = [
  ["overview", "Overview", LayoutDashboard],
  ["users", "Users", Users],
  ["committees", "Committees", Building2],
  ["permissions", "Roles & permissions", ShieldCheck],
  ["reviews", "Reviews & approvals", ClipboardCheck],
  ["finance", "Financial overview", Wallet],
  ["jobs", "Jobs & Services", BriefcaseBusiness],
  ["settings", "Platform Settings", Settings],
  ["registration", "Registration settings", Globe],
  ["reports", "Reports & audit", Activity],
];

export const ADMIN_PRIMARY_SECTION_COUNT = 5;
