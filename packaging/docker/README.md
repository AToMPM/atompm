# Instructions for AToMPM and Docker

To keep accounts and models in a folder outside the container, see [packaging/dockerPi](../dockerPi/README.md). To run AToMPM on a Raspberry Pi, see there too.

 
## Building the Image

1. Install [Docker](https://www.docker.com/).

1. Using docker's console, navigate to the root of this repository.

1. Build the docker image. This will download all dependencies you need to run AToMPM. You might need root access for this and the following commands.

1. `docker build -t atompmvm -f packaging/docker/Dockerfile .`

1. Export the docker image:

   1. `docker save atompmvm | gzip > atompmvm.tar.gz`

## Loading the Image

```
docker load < atompmvm.tar.gz
```

## Running the Container

1. Run the docker container: `docker run --name atompmrun -p 8124:8124 -ti atompmvm`
1. Open your browser and navigate to `http://localhost:8124/atompm`

## Starting and Stopping the Container

*You can run docker commands from different terminals.*

To start the container (and attach):
```
docker start -a atompmrun 
```

To attach to a container:
```
docker attach atompmrun
```

Stop container:
```
docker stop atompmrun
```

List container status
```
docker container ls -a
```

## Moving files in/out of the Container

*You can run docker commands from different terminals.*

From container to host (backup).
```
docker cp atompmrun:/opt/atompm/users/. ./atompmusers/
```

From host to container (restore):
```
docker cp ./atompmusers/. atompmrun:/opt/atompm/users/
```

## Do Once: Cleaning Up (!)

Delete container:
**Danger: you will lose all the files modified inside the VM. This includes all models created in atompm!**
```
docker rm atompmrun
```

Delete image:
```
docker image rm atompmvm
```

Delete dangling caches:
```
docker system prune
```

