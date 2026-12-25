use dioxus::prelude::*;

#[component]
pub fn Card(title: String) -> Element {
    rsx! {
        section { class: "rounded-xl border border-slate-200 p-4",
            h2 { class: "font-semibold", "{title}" }
            button { class: "mt-2 rounded-md bg-indigo-600 px-3 py-1 text-white", "Choose" }
        }
    }
}
