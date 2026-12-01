import { Banner } from "@/components/common";
export default function Loading() {
  return (
    <div className="splash" role="status">
      <Banner />
      <div className="spinner" />
      <p>Opening your school workspace…</p>
    </div>
  );
}
