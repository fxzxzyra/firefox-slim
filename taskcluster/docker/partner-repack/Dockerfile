FROM $DOCKER_IMAGE_PARENT
MAINTAINER Ben Hearsum <bhearsum@mozilla.com>

VOLUME /builds/worker/checkouts
VOLUME /builds/worker/workspace

RUN apt-get update && \
    apt-get install \
      curl \
      git \
      openssh-client

COPY known_hosts /etc/ssh/ssh_known_hosts
