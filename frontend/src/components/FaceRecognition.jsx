// Compatibility export for code that imported the former duplicate component.
// The maintained implementation lives with the login flow and stores templates
// only through the authenticated biometric API.
export { FaceRecognition as default } from "../pages/Login";
