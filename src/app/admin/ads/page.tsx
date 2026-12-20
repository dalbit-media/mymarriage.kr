import AdManager from "../../online-fair/manage/ad-manager";
import { requireAdManager } from "../../../lib/ad-manager-access";

export default async function AdManagementPage() {
  await requireAdManager();
  return <AdManager />;
}
