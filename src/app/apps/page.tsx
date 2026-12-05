import { apps } from "@/lib/catalog";
import { Discovery } from "@/components/discovery";
export const dynamic = "force-dynamic";
export const metadata = { title: "Discover apps" };
export default async function Apps({
  searchParams,
}: {
  searchParams: Promise<{ availability?: string }>;
}) {
  const { availability } = await searchParams;
  return (
    <div className="catalog-page">
      <div className="container catalog-intro">
        <h1>Discover apps</h1>
      </div>
      <Discovery
        apps={await apps()}
        initialAvailability={availability === "open" ? "open" : "all"}
      />
    </div>
  );
}
