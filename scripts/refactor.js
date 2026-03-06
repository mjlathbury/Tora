const fs = require('fs');

let content = fs.readFileSync('src/App.tsx', 'utf8');

// Convert handler signatures to async
const asyncHandlers = ['fetchData', 'handleDeleteUser', 'handleUpdateUserRole', 'handleAddUser', 'handleLogin', 'handleSubmit', 'handleStatusChange', 'handleCancel'];
for (const handler of asyncHandlers) {
  content = content.replace(new RegExp(`const ${handler} = \\((.*?)\\) => {`, 'g'), `const ${handler} = async ($1) => {`);
  content = content.replace(new RegExp(`const ${handler} = \\(\\) => {`, 'g'), `const ${handler} = async () => {`);
}

// Map the getters
content = content.replace(/JSON\.parse\(localStorage\.getItem\(STORAGE_KEYS\.USERS\) \|\| '\[\]'\)/g, "(await (await window.fetch('/.netlify/functions/getUsers')).json())");
content = content.replace(/JSON\.parse\(localStorage\.getItem\(STORAGE_KEYS\.REQUESTS\) \|\| '\[\]'\)/g, "(await (await window.fetch('/.netlify/functions/getRequests')).json())");

// Map setItems
content = content.replace(/localStorage\.setItem\(STORAGE_KEYS\.USERS, JSON\.stringify\((.*?)\)\);?/g, "await window.fetch('/.netlify/functions/saveUsers', { method: 'POST', body: JSON.stringify($1) });");
content = content.replace(/localStorage\.setItem\(STORAGE_KEYS\.REQUESTS, JSON\.stringify\((.*?)\)\);?/g, "await window.fetch('/.netlify/functions/saveRequests', { method: 'POST', body: JSON.stringify($1) });");

// Fix the main Initialization useEffect
// Change `useEffect(() => {\n    const savedUserId = localStorage.getItem(STORAGE_KEYS.USER_ID);`
// to be inside an async IIFE
content = content.replace(
  /useEffect\(\(\) => \{\n    const savedUserId = localStorage\.getItem\(STORAGE_KEYS\.USER_ID\);/,
  `useEffect(() => {
    (async () => {
      const savedUserId = localStorage.getItem(STORAGE_KEYS.USER_ID);`
);

// Close out the IIFE for the main useEffect
content = content.replace(
  /    if \(savedUserId\) \{\n      fetchData\(parseInt\(savedUserId\)\);\n    \} else \{\n      setLoading\(false\);\n    \}\n  \}, \[\]\);/,
  `    if (savedUserId) {
        await fetchData(parseInt(savedUserId));
      } else {
        setLoading(false);
      }
    })();
  }, []);`
);

// We need to fix the `if (!localStorage.getItem(STORAGE_KEYS.USERS)) {`
content = content.replace(
  /if \(!localStorage\.getItem\(STORAGE_KEYS\.USERS\)\)/g, 
  `if (((await (await window.fetch('/.netlify/functions/getUsers')).json()).length === 0))`
);

content = content.replace(
  /if \(!localStorage\.getItem\(STORAGE_KEYS\.REQUESTS\)\)/g, 
  `if (false)`
);

// Wait, the main login handler handles `users` arrays. Let's make sure things compile.
fs.writeFileSync('src/App.tsx', content, 'utf8');
console.log('Refactoring complete.');
