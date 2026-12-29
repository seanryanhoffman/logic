################################################################################
#
# tinycc
#
# A C compiler of 320 KB for the practice Linux. The compiler is built for the sandbox (i686, static);
# its small runtime library has to be compiled by tcc itself, which works because x86-64 build machines
# run i686 programs too. The C library's headers and start files are added by trim.sh at the very end,
# because Buildroot takes headers and static libraries out of the finished system.
#
################################################################################

TINYCC_VERSION = 99bb05f00fa6494edb695c2e4df8140ef85e9c0a
TINYCC_SITE = https://repo.or.cz/tinycc.git
TINYCC_SITE_METHOD = git
TINYCC_LICENSE = LGPL-2.1+
TINYCC_LICENSE_FILES = COPYING

TINYCC_RUNTIME = libtcc1.c stdatomic.c atomic.S builtin.c alloca.S alloca-bt.S tcov.c pic86.S dsohandle.c
TINYCC_CHECKER = runmain.c bt-exe.c bt-log.c bcheck.c

define TINYCC_CONFIGURE_CMDS
	cd $(@D) && ./configure --cc="$(TARGET_CC)" --cpu=i386 --config-musl --prefix=/usr --crtprefix=/usr/lib \
		--libpaths='{B}:/usr/lib:/lib' --sysincludepaths='{B}/include:/usr/include' \
		--elfinterp=/lib/ld-musl-i386.so.1 --extra-cflags="-Os" --extra-ldflags="-static"
endef

define TINYCC_BUILD_CMDS
	cd $(@D) && $(HOSTCC) -DC2STR conftest.c -o c2str.exe && ./c2str.exe include/tccdefs.h tccdefs_.h
	$(MAKE) -C $(@D) tcc
	$(foreach f,$(TINYCC_RUNTIME) $(TINYCC_CHECKER),cd $(@D)/lib && ../tcc -c $(f) -o $(basename $(f)).o \
		-B.. -I.. -nostdinc -I../include -I$(STAGING_DIR)/usr/include$(sep))
	cd $(@D)/lib && ../tcc -ar rcs ../libtcc1.a $(addsuffix .o,$(basename $(TINYCC_RUNTIME)))
endef

define TINYCC_INSTALL_TARGET_CMDS
	$(INSTALL) -D -m 0755 $(@D)/tcc $(TARGET_DIR)/usr/bin/tcc
	ln -sf tcc $(TARGET_DIR)/usr/bin/cc
endef

$(eval $(generic-package))
