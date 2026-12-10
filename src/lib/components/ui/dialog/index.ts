import { Dialog as DialogPrimitive } from "bits-ui";
import Content from "./dialog-content.svelte";
import Title from "./dialog-title.svelte";
import Description from "./dialog-description.svelte";

const Root = DialogPrimitive.Root;
const Close = DialogPrimitive.Close;

export { Root, Content, Title, Description, Close };
