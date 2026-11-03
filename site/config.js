// Site settings. Edit these, commit, and the site redeploys.
export default {
  // Shown in the header and the browser tab.
  appName: 'PDF Annotator',

  // Optional: your department or course name, shown next to the app name.
  // Example: 'UCL Institute of Education'
  owner: '',

  // Optional: a link to your own guidance page (Moodle, SharePoint, etc.).
  // Leave empty to hide the "Help" link.
  helpUrl: '',

  // Name used on comments when a student leaves the name field empty.
  defaultAuthor: 'Student',

  // Viewer features to hide. Remove an entry to switch that feature back on.
  // The full list of categories is in the README.
  disabledFeatures: [
    'redaction',            // permanently blacking out content
    'mode-form',            // building fillable form fields
    'document-protect',     // adding passwords and permissions
    'insert-signature',     // drawn and typed signatures
    'insert-rubber-stamp',  // "Approved"/"Draft" style stamps
    'insert-attachment',    // embedding other files inside the PDF
    'document-capture',     // screenshot tool
  ],
};
