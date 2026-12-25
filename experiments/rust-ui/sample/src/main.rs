use dioxus::prelude::*;

mod card;

const PLANS: [&str; 3] = ["Solo", "Team", "Company"];

fn main() {
    dioxus::launch(App);
}

#[component]
fn App() -> Element {
    let build = 1;

    rsx! {
        document::Stylesheet { href: asset!("/assets/tailwind.css") }
        main { class: "mx-auto max-w-md space-y-3 p-8",
            h1 { class: "text-2xl font-bold text-slate-900", "Pick a plan" }
            for plan in PLANS {
                card::Card { key: "{plan}", title: plan }
            }
            p { id: "build", class: "text-xs text-slate-400", "build {build}" }
        }
    }
}
