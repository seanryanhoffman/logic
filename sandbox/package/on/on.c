/* on: work on one of the practice computers.
 *
 *   on                 lists them
 *   on alice           a shell on alice
 *   on alice ip addr   one command on alice
 *   lab run alice cmd  a command on alice that goes on by itself
 *   lab ...            everything else that `lab` does is in sandbox/overlay/usr/libexec/lab, run as root
 *
 * A practice computer is a network namespace: it has its own network cards, addresses and routes, and
 * nothing else of its own but a name and what's in /etc/net/<name> (its hosts and resolv.conf). Files
 * and processes are shared. sandbox/overlay/usr/libexec/lab makes them.
 *
 * This program is installed setuid root, since only root may enter a namespace, and it stays root there:
 * the learner may do anything with a computer of their own, and Reset makes everything new.
 */
#define _GNU_SOURCE
#include <ctype.h>
#include <dirent.h>
#include <errno.h>
#include <fcntl.h>
#include <sched.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <sys/mount.h>
#include <sys/stat.h>
#include <unistd.h>

#define NETNS "/run/netns"

static void die(const char *what) { fprintf(stderr, "on: %s: %s\n", what, strerror(errno)); exit(1); }

static int by_name(const struct dirent **a, const struct dirent **b) { return strcmp((*a)->d_name, (*b)->d_name); }
static int visible(const struct dirent *e) { return e->d_name[0] != '.'; }

static int list(void) {
  struct dirent **all;
  int n = scandir(NETNS, &all, visible, by_name);
  if (n <= 0) { puts("There are no practice computers here yet. `lab host alice` makes one."); return 0; }
  for (int i = 0; i < n; i++) printf("%s%s", all[i]->d_name, i + 1 < n ? "  " : "\n");
  return 0;
}

/* The computer sees its own file where the others see theirs. */
static void own_file(const char *name, const char *file) {
  char from[128], to[64];
  snprintf(from, sizeof from, "/etc/net/%s/%s", name, file);
  snprintf(to, sizeof to, "/etc/%s", file);
  if (access(from, F_OK) == 0 && access(to, F_OK) == 0) mount(from, to, NULL, MS_BIND, NULL);
}

int main(int argc, char **argv) {
  const char *me = strrchr(argv[0], '/') ? strrchr(argv[0], '/') + 1 : argv[0];
  if (strcmp(me, "lab") == 0) {
    if (argc < 4 || strcmp(argv[1], "run") != 0) {
      char *env[] = { "PATH=/sbin:/usr/sbin:/bin:/usr/bin", NULL };
      if (setresgid(0, 0, 0) != 0 || setresuid(0, 0, 0) != 0) die("lab");
      execve("/usr/libexec/lab", argv, env);
      die("/usr/libexec/lab");
    }
    argc--; argv++;
    int away = open("/dev/null", O_RDWR);
    switch (fork()) {
      case -1: die("lab run");
      case 0: break;
      default: return 0;
    }
    setsid();
    for (int i = 0; i < 3; i++) dup2(away, i);
    close(away);
  }
  if (argc < 2) return list();
  const char *name = argv[1];
  size_t n = strlen(name);
  for (size_t i = 0; i < n; i++) if (!isalnum((unsigned char)name[i]) && name[i] != '-') n = 0;
  char path[64];
  struct stat st;
  if (n == 0 || n > 15 || (snprintf(path, sizeof path, NETNS "/%s", name), stat(path, &st) != 0)) {
    fprintf(stderr, "on: there's no computer called %s. `on` alone lists them.\n", name);
    return 1;
  }
  int fd = open(path, O_RDONLY | O_CLOEXEC);
  if (fd < 0 || setns(fd, CLONE_NEWNET) != 0) die(name);
  if (unshare(CLONE_NEWNS | CLONE_NEWUTS) != 0) die("a view of its own");
  if (mount(NULL, "/", NULL, MS_REC | MS_PRIVATE, NULL) != 0) die("a view of its own");
  own_file(name, "hosts");
  own_file(name, "resolv.conf");
  sethostname(name, strlen(name));

  /* On a computer of the practice network everybody is root, as on one's own. */
  if (setresgid(0, 0, 0) != 0 || setresuid(0, 0, 0) != 0) die("root");
  setenv("COMPUTER", name, 1);
  if (argc > 2) {
    execvp(argv[2], argv + 2);
    die(argv[2]);
  }
  execlp("bash", "bash", "--rcfile", "/etc/profile", (char *)NULL);
  die("bash");
}
