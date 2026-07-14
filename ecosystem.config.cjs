module.exports = {
  apps: [{
    name: 'glam-ai',
    script: 'src/index.js',
    cwd: '/home/agungmaruti/cfo-glam-bot',
    env: {
      NODE_ENV: 'production',
    },
    max_restarts: 10,
    restart_delay: 3000,
    error_file: 'logs/err.log',
    out_file: 'logs/out.log',
    merge_logs: true,
    time: true,
  }]
}
