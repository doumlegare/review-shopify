import { version } from "../../../../package.json";
import { Admin } from "./admin";

export default function AdminPage() {
  return <Admin version={version} />;
}
