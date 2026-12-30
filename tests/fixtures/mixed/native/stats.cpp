#include <stats.hpp>
#include "mean.h"
double stats::Sample::average() const { return mean(first, second); }
