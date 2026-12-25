import { redirect } from "next/navigation";

// 옛 단원 지도 주소. 숲(B1)은 /forest 하나로 합쳤다.
export default function OldUnitMapPage() {
  redirect("/forest");
}
