# pi-watch-path

The `watchPath` tool lets [Pi](https://pi.dev) continue working or go idle until a local path exists. It returns immediately and sends one notification with the absolute path, waking Pi if idle.

```sh
pi install git:github.com/PeronGH/pi-watch-path
```

For example, Pi can start a build in bash:

```sh
tmux new -d -c "$PWD" 'make > build.log 2>&1; echo $? > build.done.tmp && mv build.done.tmp build.done'
```

Then it can call `watchPath` with `{"path":"build.done"}` and read the exit code and log when notified. Use a fresh marker for each build: an existing path triggers immediately.

Watches last for the current session and rely on `fs.watch`. Keep the parent directory in place and leave the marker until Pi sees it.
