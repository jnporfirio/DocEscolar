// DocEscolar — ponto de entrada do app de mesa (Tauri v2).
// O app em si é o site React em src/; aqui só abrimos a janela.
// Não há comandos Rust nem acesso ao sistema de arquivos por aqui:
// os dados continuam guardados no navegador interno (IndexedDB),
// como na versão web.

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        // Plugins do Tauri (Bug 7 — janelinha de salvar do Windows):
        // dialog = diálogo nativo de salvar; fs = escrever o arquivo.
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_fs::init())
        .run(tauri::generate_context!())
        .expect("erro ao abrir o DocEscolar");
}
