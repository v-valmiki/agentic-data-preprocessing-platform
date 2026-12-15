import Landing from "@/components/landing";
import { redirect } from "next/navigation";
import "./landing.css";

export const metadata = {
  title: "Numa — Lab data workspace",
  description:
    "Combine lab files, align measurements, and explore the results. Try three sample labs in your browser.",
};
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ document?: string }>;
}) {
  const id = (await searchParams).document;
  if (typeof id === "string" && /^[a-zA-Z0-9-]{1,64}$/.test(id))
    redirect("/workspace?document=" + encodeURIComponent(id));
  return <Landing />;
}
