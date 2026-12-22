import { redirect } from "next/navigation";

export default function ForeignPolicePage() {
  redirect("/domovni-kniha?report=waiting");
}
