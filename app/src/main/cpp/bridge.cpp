#include <jni.h>
#include <string>
#include <vector>
#include <cstdio>
#include <fcntl.h>
#include <unistd.h>
#include "node.h"
extern "C" JNIEXPORT void JNICALL
Java_com_cma_livedraw_MainActivity_startNode(JNIEnv* env, jclass, jstring script, jstring user) {
  const char* s = env->GetStringUTFChars(script, 0);
  const char* u = env->GetStringUTFChars(user, 0);
  std::string log = s;
  log = log.substr(0, log.rfind('/')) + "/node.log";
  int fd = open(log.c_str(), O_WRONLY | O_CREAT | O_TRUNC, 0600);
  if (fd >= 0) { dup2(fd, 1); dup2(fd, 2); setvbuf(stdout, 0, _IONBF, 0); }
  static std::string block;
  std::vector<std::string> parts = {"node", s, u};
  std::vector<size_t> at;
  for (auto& p : parts) { at.push_back(block.size()); block += p; block.push_back('\0'); }
  static char* argv[3];
  for (int i = 0; i < 3; i++) argv[i] = &block[at[i]];
  node::Start(3, argv);
}
