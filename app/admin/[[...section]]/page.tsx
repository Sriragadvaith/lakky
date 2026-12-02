import { redirect } from "next/navigation";

export default function PreviousStaffPage() {
  redirect("/?view=inventory");
}
