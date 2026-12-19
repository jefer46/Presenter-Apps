// Mencegah jendela konsol tambahan di Windows pada build release.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

fn main() {
    presenter_gereja_lib::run()
}
