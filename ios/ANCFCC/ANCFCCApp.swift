import SwiftUI

@main struct ANCFCCApp: App {
    var body: some Scene {
        WindowGroup {
            AgentScreen()
        }
    }
}

struct AgentScreen: UIViewControllerRepresentable {
    func makeUIViewController(context: Context) -> AgentController { AgentController() }
    func updateUIViewController(_ uiViewController: AgentController, context: Context) {}
}
