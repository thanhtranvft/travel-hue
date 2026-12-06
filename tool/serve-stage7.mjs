process.env.COMBAT_TRAINING='1';
const {createServer}=await import('vite');
const server=await createServer({server:{port:5187,strictPort:true}});await server.listen();server.printUrls();
