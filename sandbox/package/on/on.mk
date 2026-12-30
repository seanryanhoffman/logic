################################################################################
#
# on: runs a command on one of the practice computers of the networking course
#
################################################################################

ON_VERSION = 1
ON_SITE = $(BR2_EXTERNAL_SANDBOX_PATH)/package/on
ON_SITE_METHOD = local

define ON_BUILD_CMDS
	$(TARGET_CC) $(TARGET_CFLAGS) -Os -Wall -o $(@D)/on $(@D)/on.c
endef

define ON_INSTALL_TARGET_CMDS
	$(INSTALL) -D -m 0755 $(@D)/on $(TARGET_DIR)/usr/bin/on
	$(INSTALL) -D -m 0755 $(@D)/on $(TARGET_DIR)/usr/bin/lab
endef

define ON_PERMISSIONS
	/usr/bin/on f 4755 0 0 - - - - -
	/usr/bin/lab f 4755 0 0 - - - - -
endef

$(eval $(generic-package))
